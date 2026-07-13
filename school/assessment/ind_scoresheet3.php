<?php
	include_once("../connections/connection.php");	
	
	//get variables 
	$class = $_GET['class'];
	$csession = $_GET['session'];
	$code = $_GET['code'];
	$scor_studid = $_GET['studid'];
		$lv = mysql_query("SELECT levelid from schoolinfo.class WHERE cid = '$class'");
	$lv1 = mysql_fetch_array($lv);
	$lv2 = $lv1['levelid'];
		
	?>
    
    
<?php  
			if (isset($_POST['sendstud']))
			{
					// get defined variables
					$ccsession = $_POST['session'];
					$ccclass = $_POST['class'];
					$ccode = $_POST['code'];
					$studid = $_POST['studid'];
					$ex1 = $_POST['ex1'];
					$ex2 = $_POST['ex2'];
					$ex3 = $_POST['ex3'];
					$ex4 = $_POST['ex4'];
					$exam = $_POST['exam'];
					$grade = $_POST['grade'];
					$level = $_POST['lv'];
					$count_studid = count($studid);
					
					//echo $count_studid; 
					//echo $studid[3];
					
					
					for ($i = 0; $i < $count_studid; $i++)
					{
						//update students assessment.
						$gtgrade = computeGrade($ex1[$i],$ex2[$i], $ex3[$i], $ex4[$i], $exam[$i], $level);
						$rmk = computeRemarks($ex1[$i],$ex2[$i], $ex3[$i], $ex4[$i], $exam[$i], $level);
					
						$insert_assess = "UPDATE schoolassess.assessment
						set ex1 = '$ex1[$i]', ex2 ='$ex2[$i]', ex3 = '$ex3[$i]', ex4 ='$ex4[$i]',tclass =ex1+ex2+ex3+ex4,
						exam = '$exam[$i]',
						pclass = ROUND((tclass *(50/60)), 1), texam = ROUND(exam*0.5,1), total = pclass + texam, 
						grade ='$gtgrade', remarks ='$rmk'
						WHERE studid ='$studid[$i]' and code = '$code' and session =$ccsession";
						
						mysql_query($insert_assess) or die(mysql_error());
						
					}
					
					
			}
			
			
			function computeGrade($e1,$e2, $e3, $e4, $exm, $vl )
			{
				$grade = '';
				
					if ($exm =='' || $exm ==0)
					{
						$grade = 'IC';
					}
					else
					{
						$tclass = $e1+ $e2 +$e3 + $e4 ;
						
						$pclass = $tclass * 0.5;
						$pexam = $exm * 0.5;
						$tt = $pclass + $pexam;
							
						if($vl == 30)
						{	
						$qu =mysql_query("SELECT grade, mark, remarks from schoolassess.grade_remarks
											WHERE mark <= '$tt' and lv = 1 limit 1");
						}
						else
						{
						$qu =mysql_query("SELECT grade, mark, remarks from schoolassess.grade_remarks
											WHERE mark <= '$tt' and lv = 0 limit 1");
						}
						$rw = mysql_fetch_assoc($qu);
						
						$grade= $rw['grade'];
						
					}
			
				return $grade;
			}
			
			function computeRemarks($e1,$e2, $e3, $e4, $exm, $vl )
			{
				$rmk = '';
				
					if ($exm ==''|| $exm ==0)
					{
						$rmk = '';
					}
					else
					{
						$tclass = $e1+ $e2 +$e3 + $e4 ;
						$pclass = $tclass * 0.5;
						$pexam = $exm * 0.5;
						$tt = $pclass + $pexam;
							
						if($vl == 30)
							{
							$qu =mysql_query("SELECT grade, mark, remarks from schoolassess.grade_remarks
											WHERE mark <= '$tt' and lv = 1 limit 1");
							}
							else
							{
						$qu =mysql_query("SELECT grade, mark, remarks from schoolassess.grade_remarks
											WHERE mark <= '$tt' and lv = 0 limit 1");
							}
						$rw = mysql_fetch_assoc($qu);
						
						$rmk= $rw['remarks'];
						
					}
			
				return $rmk;
			}
			


    
	
	// get all students in the  class
	$qustud_list = mysql_query("SELECT t1.studid, t1.code, t2.regno, concat(t2.lname, ' ', t2.fname, ' ', IFNULL(t2.mname,'')) as
								 name, pclass, texam, total,tclass,
								 t1.ex1, t1.ex2,t1.ex3, t1.ex4,  t1.exam, t1.grade
								 from schoolassess.assessment as t1
								left JOIN schoolinfo.student_tb as t2 on t2.studid = t1.studid
							WHERE t1.code = '$code' and t1.cid ='$class' and t1.session ='$csession' and t1.studid = '$scor_studid'
								order by t2.lname, t2.fname, t2.mname") or die(mysql_error());
							
	// get subject name
	$gt_subject = mysql_query("SELECT subject_name from schoolinfo.subject
								WHERE code = '$code'") or die(mysql_error());
	$qu_subj_name = mysql_fetch_array($gt_subject);
	$subj_name = strtoupper($qu_subj_name['subject_name']);
	
	// get class name
	$tg_class = mysql_query("SELECT class from schoolinfo.class
							WHERE cid = '$class'") or die(mysql_error());
	$uq_cl = mysql_fetch_array($tg_class);
	$lc_class = $uq_cl['class'];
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
                                                    		  <td class="ui-corner-top" style="padding:1%;">ADD STUDENTS MARKS 
                                                      <?php  echo " =======>>>  ". $subj_name . " ==>>> ".$lc_class; ?></td> </tr>
      
      
      
      
      
            
                                                            <tr>
                                                              <td style="color:#09C; font-weight:bold;">Please enter assessment marks of students</td> </tr>
      
      <form name="frm2" action="" method="post">
      <tr>
       <td>                                                     
      
    <table width="100%" border="0" cellpadding="0" cellspacing="1">
  <tr style="background-color:#336; color:#EEE; font-weight:bold; font-size:14px" align="center">
    <td>No.
    	<input type="hidden" name="session" value="<?php  echo $csession;?>" />
        <input type="hidden" name="class" value="<?php echo $class; ?>" />
        <input type="hidden" name="code" value="<?php  echo $code;?>" />
          <input type="hidden" name="lv" value="<?php  echo $lv2;?>" />
    </td>
    <td>Name of pupil</td>
    <td>EX1</td>
    <td>EX2</td>
    <td>EX3</td>
    <td>EX4</td>
    <td>EXM</td>
    <td>SBA</td>
    <td>SBA</td>
    <td>EXAM</td>
    <td>TOTAL</td>
    <td>Grade</td>
  </tr>
  
  <tr style="background-color:#F1F1F1; color:#000; font-weight:bold; font-size:14px" align="center">
    <td>
    </td>
    <td></td>
    <td>(15)</td>
    <td>(15)</td>
    <td>(15)</td> 
    <td>(15)</td>
    <td>(100)</td>
    <td>TOTAL</td>
    <td>50%</td>
    <td>50%</td>
    <td>100%</td>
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
    	<input type="hidden" name="studid[]" value="<?php echo $rwstud_list['studid'] ?>" />
    </td>
    <td align="left"><?php  echo $rwstud_list['name'];?></td>
    <td><input type="text" size="4" value="<?php
	 	
		if ($rwstud_list['ex1']==0)
		{
	 	echo '';
		}
		else
		{
			echo $rwstud_list['ex1'];}?>"  name="ex1[]" maxlength="4"/></td>
    <td><input type="text" size="4" value="<?php
	  	
		if( $rwstud_list['ex2']==0)
		{
			echo '';
		}
		else
		{
	 		echo$rwstud_list['ex2']; 
		}?>" name="ex2[]" maxlength="4"/></td>
    <td><input type="text" size="4" value="<?php
	  if( $rwstud_list['ex3']==0)
	  {
		  echo '';
	  }
	  else
	  {
		  echo $rwstud_list['ex3'];
	  }
	  ?>" name="ex3[]" maxlength="4"/></td>
    <td><input type="text" size="4" value="<?php  
	if( $rwstud_list['ex4']==0)
		{
			echo '';
		}
		else
		{
			echo $rwstud_list['ex4'];
		}
	?>" name="ex4[]" maxlength="4"/></td>
    <td><input type="text" size="4" value="<?php 
		if($rwstud_list['exam']==0)
		{
			echo '';
		}
		else
		{
			echo $rwstud_list['exam'];
		}
		?>"  name="exam[]" maxlength="4"/></td>
    <td><?php if($rwstud_list['tclass']==0)
		{
			echo '';
		}
		else
		{
			 echo $rwstud_list['tclass'];}?></td>
    <td><?php if($rwstud_list['pclass']==0)
		{
			echo '';
		}
		else
		{
			 echo $rwstud_list['pclass'];}?>  </td>
    <td><?php if($rwstud_list['texam']==0)
		{
			echo '';
		}
		else
		{
			echo $rwstud_list['texam']; }?></td>
    <td><?php if($rwstud_list['total']==0)
		{
			echo '';
		}
		else
		{
			echo $rwstud_list['total']; }?></td>
    <td><input type="text" size="2" value="<?php  
		if($rwstud_list['ex1']==0) 
		{
			echo '';
		}
		else
		{
			echo $rwstud_list['grade'];
		}?>"  name="grade[]" disabled="disabled" id="disabled"/>
    <input type="hidden" size="4" value="<?php  echo $rwstud_list['grade']?>"  name="grade[]" />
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
     <td><input type="text" size="4" value="<?php
	 	
		if ($rwstud_list['ex1']==0)
		{
	 	echo '';
		}
		else
		{
			echo $rwstud_list['ex1'];}?>"  name="ex1[]" maxlength="4"/></td>
    <td><input type="text" size="4" value="<?php
	  	
		if( $rwstud_list['ex2']==0)
		{
			echo '';
		}
		else
		{
	 		echo$rwstud_list['ex2']; 
		}?>" name="ex2[]" maxlength="4"/></td>
    <td><input type="text" size="4" value="<?php
	  if( $rwstud_list['ex3']==0)
	  {
		  echo '';
	  }
	  else
	  {
		  echo $rwstud_list['ex3'];
	  }
	  ?>" name="ex3[]" maxlength="4"/></td>
    <td><input type="text" size="4" value="<?php  
	if( $rwstud_list['ex4']==0)
		{
			echo '';
		}
		else
		{
			echo $rwstud_list['ex4'];
		}
	?>" name="ex4[]" maxlength="4"/></td>
    <td><input type="text" size="4" value="<?php 
		if($rwstud_list['exam']==0)
		{
			echo '';
		}
		else
		{
			echo $rwstud_list['exam'];
		}
		?>"  name="exam[]" maxlength="4"/></td>
    <td><?php if($rwstud_list['tclass']==0)
		{
			echo '';
		}
		else
		{
			 echo $rwstud_list['tclass'];}?></td>
        <td><?php if($rwstud_list['pclass']==0)
		{
			echo '';
		}
		else
		{
			echo $rwstud_list['pclass']; }?></td>
    <td><?php if($rwstud_list['texam']==0)
		{
			echo '';
		}
		else
		{
			echo $rwstud_list['texam'];} ?></td>
    <td><?php if($rwstud_list['total']==0)
		{
			echo '';
		}
		else
		{
			echo $rwstud_list['total']; }?></td>
    <td><input type="text" size="2" value="<?php  
		if($rwstud_list['ex1']==0) 
		{
			echo '';
		}
		else
		{
			echo $rwstud_list['grade'];
		}?>"  name="grade[]" disabled="disabled" id="disabled"/>
    <input type="hidden" size="4" value="<?php  echo $rwstud_list['grade']?>"  name="grade[]" />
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