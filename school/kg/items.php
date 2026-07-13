<?php
	include_once("../connections/connection.php");	
	
	//get variables 
	$class = $_POST['class'];
	$csession = $_POST['session'];
	
	?>
    
    
<?php  
			if (isset($_POST['sendstud']))
			{
					// get defined variables
					$ccsession = $_POST['session'];
					$ccclass = $_POST['class'];
					
					$studid = $_POST['studid'];
					$ex1 = $_POST['ex1'];
					$ex2 = $_POST['ex2'];
					$ex3 = $_POST['ex3'];
					$rmk = $_POST['rmk'];
					
					$count_studid = count($studid);
					
					//echo $count_studid; 
					//echo $studid[3];
					
					
					for ($i = 0; $i < $count_studid; $i++)
					{
						$instud = $studid[$i];
						
					
						$insert_assess = mysql_query("UPDATE schoolinfo.kg_items
						set trol = '$ex1[$i]', soap ='$ex2[$i]', dtol = '$ex3[$i]', amut ='$rmk[$i]'
						WHERE studid ='$instud' and  session =$ccsession") or die(mysql_error());
						
						
						
					}
					
					
			}
			
	
	// get all students in the  class
	$qustud_list = mysql_query("SELECT concat(lname, ' ', fname, ' ', IFNULL(mname, ' ')) as name, regno,
								trol, dtol, soap, amut, t1.studid
								from schoolinfo.kg_items as t1
								left JOIN schoolinfo.student_tb as t2 on t1.studid = t2.studid
								WHERE  t1.cid = '$class' and session ='$csession' and transfere =0 and dead =0 
								and completed =0
								order by lname, fname") or die(mysql_error());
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
                                                	
                                                    
                                                    <table width="100%" border="0" class="ui-corner-all" id='mid' style="margin-top:3%;">
                                                    
                                                    		<tr class="me">
                                                    		  <td class="ui-corner-top" style="padding:1%;">ITEMS SUPPLIED BY KG PARENTS TO SCHOOL</td> </tr>
      
      
      
      
      
            
                                                            <tr>
                                                              <td style="color:#09C; font-weight:bold;">Please number of items supplied</td> </tr>
      
      <form name="frm2" action="" method="post">
      <tr>
       <td>                                                     
      
    <table width="100%" border="0" cellpadding="0" cellspacing="1">
  <tr style="background-color:#336; color:#EEE; font-weight:bold; font-size:14px" align="center">
    <td width="10%">No.
    	<input type="hidden" name="session" value="<?php  echo $csession;?>" />
        <input type="hidden" name="class" value="<?php echo $class; ?>" />
    
    </td>
    <td width="35%">Name of pupil</td>
    <td width="12%">T-Roll</td>
    <td width="10%">Soap</td>
    <td width="20%">Antiseptic   </td>
    
    <td width="13%">Amount</td>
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
    	<input type="hidden" name="studid[]" value="<?php echo $rwstud_list['studid'] ?>" />
    </td>
    <td align="left"><?php  echo $rwstud_list['name'];?></td>
    <td><input type="text" size="6" value="<?php $rt = $rwstud_list['trol'];
												if ($rt == 0)
												{
												}else { echo $rt;}
												  ?>"  name="ex1[]" maxlength="4"/></td>
    <td><input type="text" size="6" value="<?php $sp = $rwstud_list['soap'];  
											if($sp == 0){}
											else{echo $sp;}
											?>" name="ex2[]" maxlength="4"/></td>
    <td><input type="text" size="6" value="<?php $dt = $rwstud_list['dtol'];  
											if($dt == 0){}
											else{echo $dt;}
											
											?>" name="ex3[]" maxlength="4"/></td>
    
    <td>
    <input type="text" name="rmk[]" value="<?php $rm = $rwstud_list['amut'];  
											if($rm ==0){}
											else{echo $rm;}
											?>"  size="20"/>
    </td>
  </tr>
  
  <?php
			}
			if($num%2 ==0)
			{
  ?>
  <tr style="background-color:#AAA" align="center">
    <td> <?php  echo $num;?></td>
    <td align="left"><?php  echo $rwstud_list['name'];?>
    	<input type="hidden" name="studid[]" value="<?php echo $rwstud_list['studid'] ?>" />
    </td>
     <td><input type="text" size="6" value="<?php $rt1 = $rwstud_list['trol'];
												if ($rt1 == 0)
												{
												}else { echo $rt1;}
												  ?>"  name="ex1[]" maxlength="4"/></td>
    <td><input type="text" size="6" value="<?php $sp1 = $rwstud_list['soap'];  
											if($sp1 == 0){}
											else{echo $sp1;}
											?>" name="ex2[]" maxlength="4"/></td>
    <td><input type="text" size="6" value="<?php $dt1 = $rwstud_list['dtol'];  
											if($dt1 == 0){}
											else{echo $dt1;}
											
											?>" name="ex3[]" maxlength="4"/></td>
    
    <td>
    <input type="text" name="rmk[]" value="<?php $rm1 = $rwstud_list['amut'];  
											if($rm1 ==0){}
											else{echo $rm1;}
											?>"  size="20"/>
    </td>
  </tr>
  
  <?php
			}
			$num ++;
  }
  ?>
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    </tr>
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