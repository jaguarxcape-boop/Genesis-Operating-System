<?php
include_once("../connections/connection.php");
	
	//get form varaibles
	$studid = $_GET['studid'];
	$csession = $_GET['session'];
	$class = $_GET['class'];
	
	//get report sheet variables
	$query_repo = mysql_query("SELECT t1.code, t3.subject_name, t1.pclass, t1.texam, t1.total, t1.grade, t1.remarks 
								from schoolassess.assessment as t1
								left JOIN schoolinfo.student_tb as t2 on t1.studid = t2.studid
								left JOIN schoolinfo.subject as t3 on t3.code = t1.code
								WHERE t2.studid ='$studid' and session ='$csession'");
	

	$query_student = mysql_query("SELECT t2.regno, concat(t2.lname, ' ', t2.fname, ' ', IFNULL(t2.mname, '')) as name,   t3.class 
								from schoolinfo.student_tb as t2
								left JOIN schoolinfo.class as t3 on t2.class = t3.cid
								WHERE t2.studid ='$studid'");
	$row_student = mysql_fetch_array($query_student);
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Promotion</title>


<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />
<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>

<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>




</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">
        
		 
                    
                    
                    
                  
                    <div id="content">  <!--begins  content-->
                     
                                <table border="0" id="left_first_table">
                                		
                                		<tr>
    
                                          <td width="78%" class="main_content">
                                                	
                                                    
                                              <table class="ui-corner-all" border="0" id='mid' style="margin-top:3%;">
                                                    
                                               		  <tr class="me">
                                               		    <td class="ui-corner-top" colspan="5" style="padding:1%;">STUDENTS PROMOTION, CONDUCT, INTEREST</td> </tr>
                                                      <tr>
                                                        <td colspan="5" style="color:#09C; font-weight:bold;">
                                                        
        <?php   
		echo $row_student['name']. " -->> ". $row_student['regno'] . " --( " . $row_student['class'] . " )";
		
		?>
                                                        
                                                        </td> 
                                                </tr>
      <form name="frm" action="dev_promoconf.php" method="post">
                                                            
        
         <tr style="background-color:#000; font-weight:bold; color:#EEE"> 
    	<td colspan="3"> Subject</td>
    	<td>&nbsp;</td>
        <td width="41%"> Remarks</td>
    </tr>
   <?php
	//get progress group 
	$qu_pross = mysql_query("SELECT progid, long_name from schoolassess.dev_prog");	
	
	while ($qu_grp  = mysql_fetch_array($qu_pross))
	{
		$grp = $qu_grp['progid'];
	
	?>
    <tr style="background-color:#666; font-family:Georgia, 'Times New Roman', Times, serif; font-size:12px; font-weight:bold; color:#FFF">
    <td colspan="3" align="center"><strong><?php  echo $qu_grp['long_name']?></strong></td>
    <td width="8%" align="center"></td>
    <td colspan="1" align="center"></td>
  </tr>
  <?php
  //get assessment variables
	$qu_assess = mysql_query("SELECT t1.code, t3.subj_name,  t1.remark
								from schoolassess.progress as t1
								left JOIN schoolinfo.student_tb as t2 on t1.studid = t2.studid
								left JOIN schoolassess.dev_subj as t3 on t3.code = t1.code
								WHERE t1.studid = '$studid' and session ='$csession' and t3.progid = '$grp' ");
  
		$num = 1;
	
		while($row_assess = mysql_fetch_array($qu_assess))
		{
			if($num%2 ==1)
			{
	?>
   <tr style="background-color:#FFF; font-weight:bold; font-size:14px ">
    <td colspan="3"><?php  echo $row_assess['subj_name']; ?></td>
    <td align="center">&nbsp;</td>
    <td colspan="1" align="left"><?php  echo $row_assess['remark']; ?></td>
  </tr>
  <?php


			}
			if($num%2 ==0)
			{
	?>
   <tr style="background-color:#DDD; font-weight:bold; font-size:14px">
    <td colspan="3"><?php  echo $row_assess['subj_name']; ?></td>
    <td align="center">&nbsp;</td>
    <td colspan="3" align="left"><?php  echo $row_assess['remark']; ?></td>
  </tr>
  
  <?php
			}
			$num++;
		}
	}
	?>
        
         <tr>
          <td colspan="5">
          <br /> 
          <hr  style=" color:#03F"/>
          
          </td></tr>
        <tr>
          <td width="42%" class="gred">Pupil's Attendance: &nbsp;</td> 
          <td colspan="4">
         <input type="hidden" name="session" value="<?php echo $csession; ?>" />
         <input type="hidden" name="class" value="<?php echo $class; ?>" />
         <input type="hidden" name="studid" value="<?php echo $studid; ?>" />
         &nbsp;
         <input type="text" name="attendance" size="5" maxlength="3" />
          </td>
          </tr>
         <tr>
          <td width="42%" class="gred">Promoted To:</td> <td colspan="4">
          
          <?php  
		  /*$qu_att = mysql_query("SELECT attitude, atid from schoolinfo.attitude_tb");
		  while($rw_att = mysql_fetch_array($qu_att))
		  {
		?>
			<option value="<?php echo $rw_att['atid']; ?>"> <?php echo $rw_att['attitude']; ?> </option>
        <?php
          }
		  */
		  ?>
          
          &nbsp; &nbsp;
          <select name="promot">
          	<option value=""> Select Class</option>
            <option value="19"> TO  REPEAT </option>
            <?php  
			switch ($class)
			{
				case 8:
				$cls =15;
				break;
				case 15:
				$cls = 16;
				break;
				case 20:
				$cls = 8;
				break;
				
			}
			
			$qu_class = mysql_query("SELECT cid, class, levelid from schoolinfo.class WHERE cid = '$cls'");
			while($rw_class = mysql_fetch_array($qu_class))
			{
				
		?>
			<option value="<?php echo $rw_class['cid']; ?>"> <?php  echo $rw_class['class'];?></option>
			<?php	
			}
			
			?>
          </select>
          </td>
          </tr>
   
                                    <tr id='bgg'>
                                                              <td></td> <td width="5%">
                                                              <input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/></td> 
                                                        <td colspan="3"></td></tr>
          </form>   
          <tr>
          <td colspan="5">
     <?php
			if(isset($_POST['send']))
			{
				
			}
	 ?>        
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

<!--  
1 get the class list
2. get the pupils in the class
3. use a link to selesct the dedials of each pupils and  update the promotion details of that pupils
4 update the conduct, interst, and attitude of each pupils in the class


->