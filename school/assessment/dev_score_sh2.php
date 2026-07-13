<?php
	include_once("../connections/connection.php");	
	
	//get variables 
	$class = $_GET['class'];
	$csession = $_GET['session'];
	$code = $_GET['code'];
	$scor_studid = $_GET['studid'];
	
		
		
	?>
  
    
<?php  
			
			

    
	
	// get all students in the  class
	$qustud_list = mysql_query("SELECT t1.code, t2.subj_name, remark from schoolassess.progress as t1
								left JOIN schoolassess.dev_subj as t2 on t2.code = t1.code
								WHERE t2.progid = '$code' and t1.studid = '$scor_studid' and t1.session = '$csession'") or die(mysql_error());
							
	// get subject name
	$gt_subject = mysql_query("SELECT long_name from schoolassess.dev_prog 
								WHERE progid = '$code'") or die(mysql_error());
	$qu_subj_name = mysql_fetch_array($gt_subject);
	$subj_name = strtoupper($qu_subj_name['long_name']);
	
	// get class name
	$tg_class = mysql_query("SELECT class from schoolinfo.class
							WHERE cid = '$class'") or die(mysql_error());
	$uq_cl = mysql_fetch_array($tg_class);
	$lc_class = $uq_cl['class'];
	
	//get name of student 
	$nt = mysql_query("SELECT t1.studid, concat(t2.lname, ' ', t2.fname, ' ', IFNULL(t2.mname,'')) as
								 name  from schoolassess.progress as t1
								left JOIN schoolinfo.student_tb as t2 on t2.studid = t1.studid
							WHERE t1.studid = '$scor_studid'") or die(mysql_error());
	$nr = mysql_fetch_array($nt);
?>


<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Student Details</title>


<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />
<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>

<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>




<style type="text/css">
#container #content #left_first_table tr .main_content #mid tr td form table {
	font-weight: bold;
}
</style>
</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">
        
		 
                    
                    
                    
                  
                    <div id="content">  <!--begins  content-->
                     
      <table width="99%" border="0" id="left_first_table">
                                		
                                		<tr>
                                        
          
                                    <td width="79%" class="main_content">
                                                	
                                                    
                                                    <table width="100%" border="0" class="ui-corner-all" id='mid' style="margin-top:3%; font-size:12px; font-family:Georgia, 'Times New Roman', Times, serif; font-weight:100">
                                                    
                                                    		<tr class="me">
                                                    		  <td class="ui-corner-top" style="padding:1%;">DEVELOPMENT PROGRESS SHEET - ADD PUPIL'S REMARKS 
                                                      <?php  echo " ====>>>CATEGORY(   ". $subj_name . " ) ==>>> ".$lc_class; ?></td> </tr>
      
      
      
      
      
            
                                                            <tr>
                                                              <td style="color:#09C; font-weight:bold;">Please select development progress assessment -- &gt;&gt;&gt;  <?php  echo $nr['name']; ?></td> 
                                                      </tr>
      
      <form name="frm2" action="dev_score_sh_conf.php" method="post">
      <tr>
       <td>                                                     
      
    <table width="100%" border="0" cellpadding="0" cellspacing="1">
  <tr style="background-color:#336; color:#EEE; font-weight:bold; font-size:14px" align="center">
    <td width="12%">No.
    	<input type="hidden" name="session" value="<?php  echo $csession;?>" />
        <input type="hidden" name="class" value="<?php echo $class; ?>" />
        <input type="hidden" name="code" value="<?php  echo $code;?>" />
        <input type="hidden" name="studid" value="<?php echo $scor_studid; ?>" />
    </td>
    <td width="44%">Progress Stubject</td>
    <td width="21%">&nbsp;</td>
    
    
    <td width="23%">Remarks</td>
  </tr>
  
  <tr style="background-color:#F1F1F1; color:#000; font-weight:bold; font-size:14px" align="center">
    <td>
    </td>
    <td></td>
    <td></td>
    
    
    <td></td>
  </tr>
  <?php
  	$num =1;
  while($rwstud_list = mysql_fetch_array($qustud_list))
  {
	  if($num%2 ==1)
			{
  ?>
  <tr style="background-color:#DDD" align="center">
    <td><?php echo $num; ?>
    	<input type="hidden" name="stbj[]" value="<?php echo $rwstud_list['code'] ?>" />
    </td>
    <td align="left"><?php  echo $rwstud_list['subj_name'];?></td>
    <td>
    	<select name="rmk[]" required = "required">
         <option value=""> --- Select Remarks ---</option>
        <?php
			
					$classquery= mysql_query("SELECT rm, remarks from schoolassess.dev_remark");
												
					while($classrow = mysql_fetch_array($classquery))
					{
			?>
            <option value="<?php  echo $classrow['remarks']; ?>"> <?php  echo $classrow['remarks']; ?></option>
            <?php
			
					}
			?>
       </select>
    </td>
  
   
    <td>
    	<?php  
		 	$rm =  $rwstud_list['remark'];
			 
			echo $rm;
		?>
    </td>
  </tr>
  
  <?php
			}
			if($num%2 ==0)
			{
  ?>
  <tr style="background-color:#AAA" align="center">
    <td> <?php  echo $num;?></td>
    <td align="left"><?php  echo $rwstud_list['subj_name'];?>
      <input type="hidden" name="stbj[]" value="<?php echo $rwstud_list['code'] ?>" />
    </td>
     <td>
     	<select name="rmk[]" required = "required">
         <option value=""> --- Select Remarks ---</option>
        <?php
			
					$classquery= mysql_query("SELECT rm, remarks from schoolassess.dev_remark");
												
					while($classrow = mysql_fetch_array($classquery))
					{
			?>
            <option value="<?php  echo $classrow['remarks']; ?>"> <?php  echo $classrow['remarks']; ?></option>
            <?php
			
					}
			?>
       </select>
     </td>
    <td>	<?php 
			$rm =  $rwstud_list['remark'];
			if ($rm == '')
			echo "";
			else 
			echo $rm;
			?>
    	</td>
    
    
  </tr>
  
  <?php
			}
			$num ++;
  }
  ?>

</table>
                                 
                 
            </td>
        </tr>
        
        <tr> 
       	 <td> <input type="submit" name="sendstud" value="Save" id="send" /></td>
        	
        </tr>
                                                    
            </form>   
            
         <tr>
         	<td>
                        </td>
         </tr>                                 
                                                
                                           </table>     
                                              
                                              
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                </td>
                                                
                                                
                                                
                                                
                                          
                                        
                                        </tr>
                      </table>
                                
                                
                                
                                  
                               
          </div><!--ends main content -->
                    
                    

        
        			
                    
                    <div id="footer_top"></div>
                    
        
        
        </div>
	<?php
	
	mysql_close($schoolcon);
	?>			
</body>
</html>