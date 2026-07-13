<?php
	include_once("../connections/connection.php");	
	
	//get variables 
	$class = $_GET['class'];
	$csession = $_GET['session'];
	$code = $_GET['code'];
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
					$hk1 = $_POST['hk1'];
					$hk2 = $_POST['hk2'];
					$hk3 = $_POST['hk3'];
					$hk4 = $_POST['hk4'];
					$t1 = $_POST['ct1'];
					$t2 = $_POST['ct2'];
					$exam = $_POST['exam'];
					$grade = $_POST['grade'];
					$level = $_POST['lv'];
					$count_studid = count($studid);
					
					//echo $count_studid; 
					//echo $studid[3];
					
					
					for ($i = 0; $i < $count_studid; $i++)
					{
						//update students assessment.
						$gtgrade = computeGrade($ex1[$i],$ex2[$i], $ex3[$i], $ex4[$i], $hk1[$i], $hk2[$i], $hk3[$i],
						 $hk4[$i], $t1[$i],$t2[$i], $exam[$i], $level);
						$rmk = computeRemarks($ex1[$i],$ex2[$i], $ex3[$i], $ex4[$i], $hk1[$i], $hk2[$i], $hk3[$i],
						 $hk4[$i], $t1[$i],$t2[$i], $exam[$i], $level);
					
						$insert_assess = "UPDATE schoolassess.assessment
						set ex1 = '$ex1[$i]', ex2 ='$ex2[$i]', ex3 = '$ex3[$i]', ex4 ='$ex4[$i]',ext =ex1+ex2+ex3+ex4,
						hw1 ='$hk1[$i]', hw2 ='$hk2[$i]',hw3 ='$hk3[$i]', hw4 ='$hk4[$i]', hwt =hw1+hw2+hw3+hw4, 
						t1='$t1[$i]', t2='$t2[$i]', tt =t1+t2, tclass= ext+hwt+tt, exam = '$exam[$i]',
						pclass =(tclass*0.3), texam = exam*0.7, total = pclass + texam, grade ='$gtgrade', remarks ='$rmk'
						WHERE studid ='$studid[$i]' and code = '$code' and session =$ccsession";
						
						mysql_query($insert_assess) or die(mysql_error());
						
					}
					
	///// position in the subject 
			//subject_position($form, $csession, $code, $class,$full);
				$quclass = mysql_query("SELECT t1.studid, t1.pclass , t1.ext , t1.total, t1.grade, t1.id  
							from schoolassess.assessment as t1
							left JOIN schoolinfo.student_tb as t2 on t2.studid = t1.studid
							WHERE t1.cid ='$class' and session = '$csession' and code = '$code'
							order by t1.total desc") or die(mysql_error());
			
	
	//count all students in the class
	$count_query = mysql_query("SELECT count(distinct(t1.studid)) as id from schoolassess.assessment as t1
								left JOIN schoolinfo.student_tb as t2 on t2.studid =t1.studid
						WHERE t1.cid ='$class' and session = '$csession' and code = '$code'	
								") or die(mysql_error());
	
	$count_fetch = mysql_fetch_array($count_query);
	 $count_t = $count_fetch['id'];
	
	$a = 0;
		
			$nwords = array("0TH", "1ST", "2ND", "3RD", "4TH", "5TH", "6TH", "7TH", "8TH", "9TH", "10TH", "11TH", "12TH", "13TH", "14TH", "15TH", "16TH", "17TH", "18TH", "19TH", "2", 30 => "3", 40 => "4", 50 => "5", 60 => "6", 70 => "7", 80 => "8", 90 => "9" );
function int_to_words($x)
       {
           global $nwords;
           if(!is_numeric($x))
           {
               $w = '#';
           }else if(fmod($x, 1) )
           {
               $w = '#';
           }else{
               if($x < 0)
               {
                   $w = 'minus ';
                   $x = -$x;
               }else{
                   $w = '';
               }
               if($x < 20)
               {
                   $w .= $nwords[$x];
               }else if($x < 100)
               {
                   $w .= $nwords[10 * floor($x/10)];
                   $r = fmod($x, 10);
                   if($r >= 0)
                   {
                       $w .= ''. $nwords[$r];
                   }
               } else if($x < 1000)
               {
                   $w .= $nwords[floor($x/100)] .' hundred';
                   $r = fmod($x, 100);
                   if($r > 0)
                   {
                       $w .= ' and '. int_to_words($r);
                   }
               } else if($x < 100000)
               {
                   $w .= int_to_words(floor($x/1000)) .' thousand';
                   $r = fmod($x, 1000);
                   if($r > 0)
                   {
                       $w .= ' ';
                       if($r < 100)
                       {
                           $w .= 'and ';
                       }
                       $w .= int_to_words($r);
                   }
               } else {
                   $w .= int_to_words(floor($x/100000)) .' million';
                   $r = fmod($x, 100000);
                   if($r > 0)
                   {
                       $w .= ' ';
                       if($r < 100)
                       {
                           $word .= 'and ';
                       }
                       $w .= int_to_words($r);
                   }
               }
           }
           return $w;
	   }
	   ///
	   
	   while($qu_fetch = mysql_fetch_array($quclass))
	{
		$a++;
		$tid[] = $qu_fetch['id'];
		$studid[] = $qu_fetch['studid'];
		$to_mark[] = $qu_fetch['total'];
		
	}
		
		for ($i = 0; $i < $a; $i++)
		{
			if (($i == 0 ) )
			{
				$ooo = $tid[$i];
				$words = ucwords(int_to_words($i +1));
				$qu_update = mysql_query("UPDATE schoolassess.assessment
							set position ='$words'
							WHERE id = '$ooo'")
							or die(mysql_error());
				
			}else
			{
			
			
			if ($to_mark[$i] == $to_mark[$i-1])
			{
				$words = ucwords(int_to_words($i));
				$ooo = $tid[$i];
				$qu_update = mysql_query("UPDATE schoolassess.assessment
							set position ='$words'
							WHERE id = '$ooo'")
							or die(mysql_error());
			}
			else
			{
				$words = ucwords(int_to_words($i+1));
				$ooo = $tid[$i];
				$qu_update = mysql_query("UPDATE schoolassess.assessment
							set position ='$words'
							WHERE id = '$ooo'")
							or die(mysql_error());
				
			}
			}
		}
				
				
		///end of position		
				
					
					
			}
			
			function computeGrade($e1,$e2, $e3, $e4, $h1, $h2, $h3, $h4, $t1,$t2, $exm, $vl)
			{
				$grade = '';
				
					if ($exm =='' || $exm ==0)
					{
						$grade = 'IC';
					}
					else
					{
						
						$tclass = $e1+ $e2 +$e3 + $e4 + $h1 + $h2 +  $h3 + $h4 + $t1 + $t2;
						
						$pclass = $tclass* 0.3;
						$pexam = $exm*0.7;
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
			
			function computeRemarks($e1,$e2, $e3, $e4, $h1, $h2, $h3, $h4, $t1,$t2, $exm, $lv)
			{
				$rmk = '';
				
					if ($exm ==''|| $exm ==0)
					{
						$rmk = '';
					}
					else
					{
						$tclass = $e1+ $e2 +$e3 + $e4 + $h1 + $h2 +  $h3 + $h4 + $t1 + $t2;
						$pclass = $tclass * 0.3;
						$pexam = $exm * 0.7;
						$tt = $pclass + $pexam;
							if($lv == 30)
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
								 name, pclass, texam, total,
								 t1.ex1, t1.ex2,t1.ex3, t1.ex4, t1.hw1,t1.hw2,t1.hw3, t1.hw4, t1.t1, t1.t2, t1.exam, t1.grade, t1.position
								 from schoolassess.assessment as t1
								left JOIN schoolinfo.student_tb as t2 on t2.studid = t1.studid
								WHERE t1.code = '$code' and t1.cid ='$class' and t1.session ='$csession'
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
        <input type="text" name="lv" value="<?php  echo $lv2;?>" />
    </td>
    <td>Name of pupil</td>
    <td>EX1</td>
    <td>EX2</td>
    <td>EX3</td>
    <td>EX4</td>
    <td>HK1</td>
    <td>HK2</td>
    <td>HK3</td>
    <td>HK4</td>
    <td>CT1</td>
    <td>CT2</td>
    <td>EXM</td>
    <td>30%</td>
    <td>70%</td>
    <td>100%</td>
    <td>Grade</td>
  </tr>
  
  <tr style="background-color:#F1F1F1; color:#000; font-weight:bold; font-size:14px" align="center">
    <td>
    </td>
    <td></td>
    <td>(10)</td>
    <td>(10)</td>
    <td>(10)</td> 
    <td>(10)</td>
    <td>(5)</td>
    <td>(5)</td>
    <td>(5)</td>
    <td>(5)</td>
    <td>(20)</td>
    <td>(20)</td>
    <td>(100)</td>
    <td colspan="4"></td>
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
	if( $rwstud_list['hw1']==0)
	{
		echo '';
	}
	else
	{
		echo $rwstud_list['hw1'];
	}
	?>"  name="hk1[]" maxlength="4"/></td>
    <td><input type="text" size="4" value="<?php 
		if($rwstud_list['hw2']==0)
		{
			echo '';
		}
		else
		{
			echo $rwstud_list['hw2'];
		}
		?>" name="hk2[]" maxlength="4"/></td>
    <td><input type="text" size="4" value="<?php  
		if($rwstud_list['hw3']==0)
		{
			echo '';
		}
		else
		{
			echo $rwstud_list['hw3'];
		}
		?>" name="hk3[]" maxlength="4"/></td>
    <td><input type="text" size="4" value="<?php  
		if($rwstud_list['hw4']==0)
		{
			echo '';
		}
		else
		{
			echo $rwstud_list['hw4'];
		}
		?>" name="hk4[]" maxlength="4"/></td>
    <td><input type="text" size="4" value="<?php  
		if($rwstud_list['t1']==0)
		{
			echo '';
		}
		else
		{
			echo $rwstud_list['t1'];
		}
		?>"  name="ct1[]" maxlength="4"/></td>
    <td><input type="text" size="4" value="<?php  
		if($rwstud_list['t2']==0)
		{
			echo '';
		}
		else
		{
			echo  $rwstud_list['t2'];
		}
		?>"  name="ct2[]" maxlength="4"/></td>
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
    <td><input type="text" size="1" value="<?php  
		if($rwstud_list['ex1']==0) 
		{
			echo '';
		}
		else
		{
			echo $rwstud_list['grade'];
		}?>"  name="grade[]" disabled="disabled" id="disabled"/>
    <input type="hidden" size="4" value="<?php  echo $rwstud_list['grade']?>"  name="grade[]" />
    <input type="text" size="2" name="post" value="<?php echo $rwstud_list['position']; ?>" disabled="disabled" id="disabled" />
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
	if( $rwstud_list['hw1']==0)
	{
		echo '';
	}
	else
	{
		echo $rwstud_list['hw1'];
	}
	?>"  name="hk1[]" maxlength="4"/></td>
    <td><input type="text" size="4" value="<?php 
		if($rwstud_list['hw2']==0)
		{
			echo '';
		}
		else
		{
			echo $rwstud_list['hw2'];
		}
		?>" name="hk2[]" maxlength="4"/></td>
    <td><input type="text" size="4" value="<?php  
		if($rwstud_list['hw3']==0)
		{
			echo '';
		}
		else
		{
			echo $rwstud_list['hw3'];
		}
		?>" name="hk3[]" maxlength="4"/></td>
    <td><input type="text" size="4" value="<?php  
		if($rwstud_list['hw4']==0)
		{
			echo '';
		}
		else
		{
			echo $rwstud_list['hw4'];
		}
		?>" name="hk4[]" maxlength="4"/></td>
    <td><input type="text" size="4" value="<?php  
		if($rwstud_list['t1']==0)
		{
			echo '';
		}
		else
		{
			echo $rwstud_list['t1'];
		}
		?>"  name="ct1[]" maxlength="4"/></td>
    <td><input type="text" size="4" value="<?php  
		if($rwstud_list['t2']==0)
		{
			echo '';
		}
		else
		{
			echo  $rwstud_list['t2'];
		}
		?>"  name="ct2[]" maxlength="4"/></td>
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
    <td><input type="text" size="1" value="<?php  
		if($rwstud_list['ex1']==0) 
		{
			echo '';
		}
		else
		{
			echo $rwstud_list['grade'];
		}?>"  name="grade[]" disabled="disabled" id="disabled"/>
    <input type="hidden" size="4" value="<?php  echo $rwstud_list['grade']?>"  name="grade[]" />
    <input type="text" size="2" name="post" value="<?php echo $rwstud_list['position']; ?>" disabled="disabled" id="disabled" />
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